"""Optional rendering check using headless Impress and PyMuPDF on QA files only."""
from pathlib import Path
import os
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import pymupdf

results = Path(__file__).parent.resolve() / 'results'
expected = {
    'scaled': (1530000, 2160000, 1714500, 1238250),
    'aligned': (3714750, 2809875, 1714500, 1238250),
    'position-reset': (914400, 1828800, 1143000, 825500),
}

with TemporaryDirectory(prefix='alpineoffice-slides-') as name:
    target = Path(name)
    env = dict(os.environ, XDG_CACHE_HOME=str(target/'cache'))
    subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', target,
                    *(results / (key+'.pptx') for key in expected), results/'notes-copy.pptx',
                    results/'styled.pptx', results/'styled-off.pptx', results/'first-notes.pptx'],
                   check=True, timeout=240, env=env)
    for key,styled in [('styled',True),('styled-off',False)]:
        with pymupdf.open(target / (key+'.pdf')) as pdf:
            page = pdf[0]
            spans = [s for block in page.get_text('dict')['blocks']
                     for line in block.get('lines',[]) for s in line['spans']]
            assert ''.join(s['text'] for s in spans) == 'Alpen & Täler'
            for span in spans:
                if styled:
                    assert abs(span['size']-32)<0.1,span['size']
                    assert span['color']==0x7D263B,span['color']
                assert bool(span['flags'] & pymupdf.TEXT_FONT_BOLD) == styled
                assert bool(span['flags'] & pymupdf.TEXT_FONT_ITALIC) == styled
            baseline = spans[0]['origin'][1]
            underline = any(d['type']=='s' and d['rect'].width>100 and d['rect'].height<1
                            and abs(d['rect'].y0-baseline)<10 for d in page.get_drawings())
            assert underline == styled
            print('PASS Impress rendered bold, italic and underline state', key)
    for key, geometry in expected.items():
        with pymupdf.open(target / (key+'.pdf')) as pdf:
            assert len(pdf) == 2
            images = pdf[0].get_image_info()
            assert len(images) == 1
            left, top, right, bottom = images[0]['bbox']
            actual = left, top, right-left, bottom-top
            # 914400 EMU/inch divided by 72 PDF points/inch.
            assert all(abs(n-u/12700)<1 for n,u in zip(actual,geometry)), (key,actual)
            print('PASS Impress rendered image position and size', key)
    with pymupdf.open(target/'notes-copy.pdf') as pdf:
        assert len(pdf)==2
        text = [page.get_text() for page in pdf]
        assert 'Übersicht' in text[0] and 'Alpen & Täler' in text[1], text
        assert not any(term in ''.join(text) for term in ('Zweiter Vortrag', 'Grüße', 'Nur intern'))
    subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                    '--headless', '--convert-to', 'odp', '--outdir', target,
                    results/'notes-copy.pptx', results/'breaks.pptx', results/'first-notes.pptx'], check=True, timeout=240, env=env)
    with pymupdf.open(target/'first-notes.pdf') as pdf:
        text=[page.get_text() for page in pdf]
        assert len(text)==2 and 'Übersicht' in text[0] and 'Alpen & Täler' in text[1],text
        assert not any(term in ''.join(text) for term in ('Nur Übersicht','Vertraulich','Zweite Zeile'))
    with ZipFile(target/'first-notes.odp') as odp:
        document=ET.fromstring(odp.read('content.xml'))
        notes=[''.join(node.itertext()) for node in document.findall('.//{*}page/{*}notes')]
        assert len(notes)==2 and 'Nur Übersicht' in notes[0] and 'Vertraulich' not in notes[0],notes
        assert 'Vertraulich <Team> & Gäste' in notes[1] and 'Zweite Zeile' in notes[1] and 'Nur Übersicht' not in notes[1],notes
    print('PASS Impress keeps first speaker notes private in PDF and associated in ODP')
    with ZipFile(target/'notes-copy.odp') as odp:
        document = ET.fromstring(odp.read('content.xml'))
    pages = document.findall('.//{urn:oasis:names:tc:opendocument:xmlns:drawing:1.0}page')
    notes = [''.join(page.find('{urn:oasis:names:tc:opendocument:xmlns:presentation:1.0}notes').itertext())
             for page in pages]
    assert len(notes)==2 and 'Zweiter Vortrag' in notes[0] and 'Grüße' not in notes[0], notes
    assert 'Grüße <Team> & Gäste' in notes[1] and 'Nur intern' in notes[1] and 'Zweiter Vortrag' not in notes[1], notes
    print('PASS Impress associates speaker notes with reordered slides and excludes them from PDF')
    with ZipFile(target/'breaks.odp') as odp:
        document = ET.fromstring(odp.read('content.xml'))
    text_ns='{urn:oasis:names:tc:opendocument:xmlns:text:1.0}'
    for br in document.iter(text_ns+'line-break'):
        br.text='\n'
    paragraphs=[''.join(p.itertext()) for p in document.iter(text_ns+'p')]
    assert 'Alpen\n\n& Täler' in paragraphs and 'Erste Zeile\nZweite Zeile' in paragraphs, paragraphs
    print('PASS Impress preserves PPTX title and speaker note breaks in ODP')
