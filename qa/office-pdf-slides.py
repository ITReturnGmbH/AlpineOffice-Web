"""Reopen the browser's PDF-derived presentation in desktop Impress."""
from pathlib import Path
import os
import subprocess
import sys
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / 'suite-030/results'
expected = [['Alpine', '030'], ['Zweite', 'Grüße', 'aus', 'Österreich', 'Budget', '50', '€']]
draw = '{urn:oasis:names:tc:opendocument:xmlns:drawing:1.0}'
with TemporaryDirectory(prefix='pdf-to-impress-') as name:
    target = Path(name)
    env = dict(os.environ, XDG_CACHE_HOME=str(target / 'cache'))
    subprocess.run(['soffice', '--version'], env=env, check=True, timeout=60)
    for fmt in ['odp', 'pdf']:
        subprocess.run(['soffice', '-env:UserInstallation=' + (target / 'profile').as_uri(),
                        '--headless', '--convert-to', fmt, '--outdir', target,
                        source / 'pdf-to-slides.pptx'], env=env, check=True, timeout=180)
    with ZipFile(target / 'pdf-to-slides.odp') as odp:
        document = ET.fromstring(odp.read('content.xml'))
    editable = []
    for page in document.iter(draw + 'page'):
        # Only count editable shapes on the slide itself, excluding notes.
        editable.append(' '.join(''.join(shape.itertext()) for shape in page
                                 if shape.tag in (draw + 'frame', draw + 'custom-shape')).split())
    assert editable == expected, editable
    text = subprocess.check_output(['pdftotext', '-layout', '-enc', 'UTF-8',
                                    target / 'pdf-to-slides.pdf', '-'], timeout=60).decode()
    pages = [page.split() for page in text.split('\f')]
    assert pages == expected + [[]], pages
    print('PASS Impress editable shapes and PDF text on both pages in order')
