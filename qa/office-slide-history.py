"""Open the PPTX history exports in Impress and check the audience copies."""
from pathlib import Path
import os
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

source = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
draw = '{urn:oasis:names:tc:opendocument:xmlns:drawing:1.0}'
presentation = '{urn:oasis:names:tc:opendocument:xmlns:presentation:1.0}'
files = ['history-original', 'history', 'history-redone']

with TemporaryDirectory(prefix='slides-history-') as name:
    root = Path(name)
    for fmt in ['odp', 'pdf']:
        subprocess.run(['soffice', '-env:UserInstallation=' + (root / 'profile').as_uri(),
                        '--headless', '--convert-to', fmt, '--outdir', root,
                        *(source / (stem + '.pptx') for stem in files)], check=True, timeout=300,
                       env={**os.environ, 'XDG_CACHE_HOME': str(root / 'cache')})
    for stem in files:
        original = stem == 'history-original'
        with ZipFile(root / (stem + '.odp')) as archive:
            xml = ET.fromstring(archive.read('content.xml'))
        pages = list(xml.iter(draw + 'page'))
        assert len(pages) == 2
        page = pages[0 if original else 1]
        objects = [''.join(child.itertext()) for child in page if child.tag.startswith(draw)]
        notes = ''.join(page.find(presentation + 'notes').itertext())
        assert ('Alpen & Täler' if original else 'Neu 2026') in objects, objects
        assert ('ProjektAlpen' in objects) == (not original), objects
        assert ('Erster Vortrag' if original else 'InternWien') in notes, notes
        assert 'Nur intern' in notes, notes
        pdf = subprocess.check_output(['pdftotext', root / (stem + '.pdf'), '-'], timeout=60).decode()
        assert pdf.count('\f') == (2 if original else 1), pdf
        assert 'Übersicht' in pdf and ('Alpen & Täler' in pdf) == original, pdf
        assert all(value not in pdf for value in ['Projekt', 'Neu 2026', 'Intern', 'Nur intern', 'Vortrag']), pdf
        print('PASS desktop Impress history, notes and visible pages', stem)
