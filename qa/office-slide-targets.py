"""Compare the text and position of protected slide content after browser editing."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree

source = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
with TemporaryDirectory(prefix='slides-targets-') as name:
    target = Path(name)
    inputs = ['character-target', 'character-target-copy']
    subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', target,
                    *(source/(stem+'.pptx') for stem in inputs)],
                   check=True, timeout=240, env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')))
    protected = {'Bergsee', 'Gesperrt', 'Ersatz'}
    positions = []
    for stem in inputs:
        xml = ElementTree.fromstring(subprocess.check_output(
            ['pdftotext', '-bbox', target/(stem+'.pdf'), '-']))
        page, = xml.findall('.//{*}page')
        words = page.findall('.//{*}word')
        free = ['Tal'] if stem == inputs[0] else ['Tal', '&', 'Höhe']
        assert sorted(word.text for word in words) == sorted([*protected, *free])
        positions.append({word.text: word.attrib for word in words if word.text in protected})
    assert positions[0] == positions[1], positions
    print('PASS Impress rendered the same protected texts and bounding boxes in both PDFs')
