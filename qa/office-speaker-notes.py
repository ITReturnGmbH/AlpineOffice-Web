"""Reopen synthetic PPTX note edits as ODP in desktop Impress."""
from pathlib import Path
import os
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

source = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
draw = '{urn:oasis:names:tc:opendocument:xmlns:drawing:1.0}'
presentation = '{urn:oasis:names:tc:opendocument:xmlns:presentation:1.0}'
text = '{urn:oasis:names:tc:opendocument:xmlns:text:1.0}'


def verify(path, added):
    with ZipFile(path) as archive:
        root = ET.fromstring(archive.read('content.xml'))
    pages = list(root.iter(draw+'page'))
    assert len(pages) == 5
    titles = ['Übersicht', 'Alpen & Täler', 'Leer', 'Geschützt', 'Zusatz']
    expected = ['Bestehende Notiz', 'Erster Teil <Ä> &\nZweiter Teil' if added else '',
                'Vorher leer', 'Unverändert', 'Letzte Folie' if added else '']
    for page, title, note in zip(pages, titles, expected, strict=True):
        visible = [''.join(frame.itertext()) for frame in page.findall(draw+'frame')]
        assert title in visible, visible
        assert not note or note.splitlines()[0] not in ''.join(visible)
        notes, = page.findall(presentation+'notes')
        frame, = [f for f in notes.findall(draw+'frame') if f.get(presentation+'class') == 'notes']
        for br in frame.iter(text+'line-break'):
            br.text = '\n'
        actual = ''.join(frame.itertext())
        assert actual == note, (title, actual, note)
    assert pages[1].find('.//'+draw+'image') is not None
    print('PASS Impress note bodies and visible slide contents', path.name)


def verify_adjacent(path):
    with ZipFile(path) as archive:
        root = ET.fromstring(archive.read('content.xml'))
    pages = list(root.iter(draw+'page'))
    assert len(pages) == 5
    style = '{urn:oasis:names:tc:opendocument:xmlns:style:1.0}'
    fo = '{urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0}'
    styles = {s.get(style+'name'): s.find(style+'text-properties')
              for s in root.iter(style+'style') if s.get(style+'family') == 'text'}
    for container, kind in [(pages[0], 'title'), (pages[1].find(presentation+'notes'), 'notes')]:
        frame, = [f for f in container.findall(draw+'frame') if f.get(presentation+'class') == kind]
        br, = frame.iter(text+'line-break')
        br.text = '\n'
        assert ''.join(frame.itertext()) == 'Neu\nFolge · Ende'
        suffix, = [s for s in frame.iter(text+'span') if s.text == ' · Ende']
        assert styles[suffix.get(text+'style-name')].get(fo+'font-style') == 'italic'
    print('PASS Impress title and notes retain line break and single italic suffix')


def verify_native(path):
    with ZipFile(path) as archive:
        root = ET.fromstring(archive.read('content.xml'))
    pages = list(root.iter(draw+'page'))
    assert len(pages) == 2
    for page, title, expected in zip(pages, ['Alpine 030', 'Zweite'], ['', 'Sprechertext'], strict=True):
        notes, = page.findall(presentation+'notes')
        content = ''.join(''.join(f.itertext()) for f in notes.findall(draw+'frame')
                          if f.get(presentation+'class') == 'notes')
        assert content == expected, (title, content)
        page.remove(notes)
        visible = ''.join(page.itertext())
        assert title in visible and 'Sprechertext' not in visible, visible
    print('PASS Impress keeps native presenter notes separate from audience text')


if __name__ == '__main__':
    with TemporaryDirectory(prefix='slides-notes-') as name:
        target = Path(name)
        files = ['added-notes', 'cleared-notes']
        subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                        '--headless', '--convert-to', 'odp', '--outdir', target,
                        *(source/(file+'.pptx') for file in [*files, 'adjacent-copy', 'new'])], check=True,
                       env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')), timeout=240)
        verify_native(target/'new.odp')
        verify_adjacent(target/'adjacent-copy.odp')
        for file in files:
            verify(target/(file+'.odp'), file == 'added-notes')
